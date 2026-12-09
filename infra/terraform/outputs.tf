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
