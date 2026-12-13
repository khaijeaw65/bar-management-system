# One JSON secret for the app. Values arrive as sensitive variables from scripts/apply.sh
# (app/backend/.env); the JWT signing key is generated here. The DB password is NOT here —
# RDS manages it in its own secret (data.tf).

resource "random_password" "jwt_access" {
  length  = 48
  special = false
}

resource "aws_secretsmanager_secret" "app" {
  name = "${local.name}/app"
  # 0 = delete at once on destroy, so a later apply can reuse the name.
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "app" {
  secret_id = aws_secretsmanager_secret.app.id
  secret_string = jsonencode({
    JWT_ACCESS_SECRET    = random_password.jwt_access.result
    LINE_CHANNEL_ID      = var.line_channel_id
    LINE_CHANNEL_SECRET  = var.line_channel_secret
    EASYSLIP_API_KEY     = var.easyslip_api_key
    TURNSTILE_SECRET_KEY = var.turnstile_secret_key
    EXPO_ACCESS_TOKEN    = var.expo_access_token
    DEV_OWNER_LINE_SUBS  = var.dev_owner_line_subs
  })
}
