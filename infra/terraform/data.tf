# RDS PostgreSQL + ElastiCache Redis in the data subnets, reachable only from the app SG.

resource "aws_db_subnet_group" "db" {
  name       = "${local.name}-db"
  subnet_ids = aws_subnet.data[*].id
}

# rds.force_ssl defaults to 1 on PostgreSQL 15+. 0 lets the NODE_ENV=local demo-history seed
# connect without SSL (database-options.ts: local → ssl off); the app runs production → SSL on.
resource "aws_db_parameter_group" "db" {
  name   = "${local.name}-pg16"
  family = "postgres16"

  parameter {
    name  = "rds.force_ssl"
    value = "0"
  }
}

resource "aws_db_instance" "db" {
  identifier = "${local.name}-db"

  engine         = "postgres"
  engine_version = "16" # major only: minor auto-upgrades do not show as drift
  instance_class = "db.t3.micro"

  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  db_name  = "bar"
  username = "bar"
  # RDS keeps the password in its own Secrets Manager secret — never in Terraform state.
  manage_master_user_password = true

  db_subnet_group_name   = aws_db_subnet_group.db.name
  vpc_security_group_ids = [aws_security_group.rds.id]
  parameter_group_name   = aws_db_parameter_group.db.name
  publicly_accessible    = false
  multi_az               = false

  backup_retention_period = 1
  skip_final_snapshot     = true
  deletion_protection     = false
  apply_immediately       = true
}

resource "aws_elasticache_subnet_group" "redis" {
  name       = "${local.name}-redis"
  subnet_ids = aws_subnet.data[*].id
}

# No in-transit encryption and no AUTH: bull-connection.ts drops rediss:// TLS (BACKLOG BRIEF-013 S2).
# The redis SG admits only the app SG.
resource "aws_elasticache_cluster" "redis" {
  cluster_id           = "${local.name}-redis"
  engine               = "redis"
  engine_version       = "7.1"
  node_type            = "cache.t4g.micro"
  num_cache_nodes      = 1
  parameter_group_name = "default.redis7"
  port                 = 6379

  subnet_group_name  = aws_elasticache_subnet_group.redis.name
  security_group_ids = [aws_security_group.redis.id]
  apply_immediately  = true
}
