# ECS cluster, IAM roles, logs and the one-off `ops` task (migrations, seeds — run-task.sh).
# The api/web services (services.tf) and the ops task share local.app_environment / local.app_secrets.

locals {
  ops_container_name = "api"
  log_stream_prefix  = "ops"

  # Non-secret app env (P9). No AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY: the SDK uses the task role.
  # DEMO_LOGIN_ENABLED=true: demo-login endpoint on the AWS dev stack (DR-038, BRIEF-081).
  app_environment = [
    { name = "NODE_ENV", value = "production" },
    { name = "PORT", value = "8080" },
    { name = "OPENAPI_ENABLED", value = "true" },
    { name = "DEMO_LOGIN_ENABLED", value = "true" },
    { name = "PGHOST", value = aws_db_instance.db.address }, # .address: .endpoint carries :port
    { name = "PGPORT", value = "5432" },
    { name = "PGUSER", value = aws_db_instance.db.username },
    { name = "PGDATABASE", value = aws_db_instance.db.db_name },
    { name = "REDIS_URL", value = "redis://${aws_elasticache_cluster.redis.cache_nodes[0].address}:6379" },
    { name = "AWS_REGION", value = local.region },
    { name = "S3_BUCKET", value = aws_s3_bucket.app.bucket },
    { name = "FRONTEND_URL", value = "https://pos.${var.domain_name}" },
    { name = "LINE_CALLBACK_URL", value = "https://api.${var.domain_name}/api/auth/line/callback" },
    { name = "JWT_ACCESS_TTL", value = "15m" },
    { name = "REFRESH_TTL_DAYS", value = "7" },
    { name = "MOBILE_REFRESH_TTL_DAYS", value = "30" },
    { name = "PAYMENT_QR_TTL_SECONDS", value = "900" },
    { name = "EASYSLIP_BASE_URL", value = "https://api.easyslip.com/v2" },
  ]

  app_secret_keys = [
    "JWT_ACCESS_SECRET",
    "LINE_CHANNEL_ID",
    "LINE_CHANNEL_SECRET",
    "EASYSLIP_API_KEY",
    "TURNSTILE_SECRET_KEY",
    "EXPO_ACCESS_TOKEN",
    "DEV_OWNER_LINE_SUBS",
  ]

  app_secrets = concat(
    [for key in local.app_secret_keys : { name = key, valueFrom = "${aws_secretsmanager_secret.app.arn}:${key}::" }],
    [{ name = "PGPASSWORD", valueFrom = "${aws_db_instance.db.master_user_secret[0].secret_arn}:password::" }],
  )
}

resource "aws_ecs_cluster" "main" {
  name = local.name
}

resource "aws_cloudwatch_log_group" "ecs" {
  name              = "/ecs/${local.name}"
  retention_in_days = 14
}

data "aws_iam_policy_document" "ecs_tasks_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

# Execution role: ECS agent pulls the image, writes logs, reads the two secrets at task start.
resource "aws_iam_role" "execution" {
  name               = "${local.name}-ecs-execution"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume.json
}

resource "aws_iam_role_policy_attachment" "execution" {
  role       = aws_iam_role.execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

data "aws_iam_policy_document" "execution_secrets" {
  statement {
    actions = ["secretsmanager:GetSecretValue"]
    resources = [
      aws_secretsmanager_secret.app.arn,
      aws_db_instance.db.master_user_secret[0].secret_arn, # default aws/secretsmanager key — no KMS grant
    ]
  }
}

resource "aws_iam_role_policy" "execution_secrets" {
  name   = "${local.name}-secrets"
  role   = aws_iam_role.execution.id
  policy = data.aws_iam_policy_document.execution_secrets.json
}

# Task role: what the app itself may call — the app bucket only.
resource "aws_iam_role" "task" {
  name               = "${local.name}-ecs-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume.json
}

data "aws_iam_policy_document" "task_s3" {
  statement {
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.app.arn}/*"]
  }

  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.app.arn]
  }
}

resource "aws_iam_role_policy" "task_s3" {
  name   = "${local.name}-s3"
  role   = aws_iam_role.task.id
  policy = data.aws_iam_policy_document.task_s3.json
}

# One-off tasks: same api image, command given by run-task.sh. Tag `dev` moves on each push (P12),
# so this definition never depends on the current commit.
resource "aws_ecs_task_definition" "ops" {
  family                   = "${local.name}-ops"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "ARM64"
  }

  container_definitions = jsonencode([{
    name        = local.ops_container_name
    image       = "${aws_ecr_repository.app["api"].repository_url}:dev"
    essential   = true
    environment = local.app_environment
    secrets     = local.app_secrets
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.ecs.name
        awslogs-region        = local.region
        awslogs-stream-prefix = local.log_stream_prefix
      }
    }
  }])
}
