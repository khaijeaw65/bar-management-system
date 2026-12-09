output "region" {
  value = local.region
}

output "vpc_id" {
  value = aws_vpc.main.id
}

output "public_subnet_ids" {
  value = aws_subnet.public[*].id
}

output "data_subnet_ids" {
  value = aws_subnet.data[*].id
}

output "security_group_ids" {
  value = {
    alb   = aws_security_group.alb.id
    app   = aws_security_group.app.id
    rds   = aws_security_group.rds.id
    redis = aws_security_group.redis.id
  }
}

output "rds_endpoint" {
  value = aws_db_instance.db.address
}

output "rds_engine_version" {
  value = aws_db_instance.db.engine_version_actual
}

output "redis_endpoint" {
  value = aws_elasticache_cluster.redis.cache_nodes[0].address
}

output "app_bucket" {
  value = aws_s3_bucket.app.bucket
}

output "ecr_api_url" {
  value = aws_ecr_repository.app["api"].repository_url
}

output "ecr_web_url" {
  value = aws_ecr_repository.app["web"].repository_url
}

output "cluster_name" {
  value = aws_ecs_cluster.main.name
}

output "ops_task_definition" {
  value = aws_ecs_task_definition.ops.family
}

output "ops_container_name" {
  value = local.ops_container_name
}

output "log_group" {
  value = aws_cloudwatch_log_group.ecs.name
}

output "log_stream_prefix" {
  value = local.log_stream_prefix
}

output "app_secret_arn" {
  value = aws_secretsmanager_secret.app.arn
}

output "execution_role_arn" {
  value = aws_iam_role.execution.arn
}

output "task_role_arn" {
  value = aws_iam_role.task.arn
}

output "alb_dns_name" {
  value = aws_lb.main.dns_name
}

output "pos_url" {
  value = "https://pos.${var.domain_name}"
}

output "api_url" {
  value = "https://api.${var.domain_name}"
}

output "api_service_name" {
  value = aws_ecs_service.api.name
}

output "web_service_name" {
  value = aws_ecs_service.web.name
}

output "api_target_group_arn" {
  value = aws_lb_target_group.api.arn
}

output "web_target_group_arn" {
  value = aws_lb_target_group.web.arn
}
