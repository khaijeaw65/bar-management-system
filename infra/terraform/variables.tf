# Every input is required; scripts/apply.sh exports them as TF_VAR_* from DOMAIN_NAME and
# app/backend/.env. Secret values end up in state (private, encrypted, versioned bucket — accepted, P7).

variable "domain_name" {
  description = "Route 53 domain (DR-037). pos.<domain> = web, api.<domain> = api."
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$", var.domain_name))
    error_message = "domain_name must be a bare lowercase domain such as example.com (no scheme, no path)."
  }
}

variable "line_channel_id" {
  type      = string
  sensitive = true
}

variable "line_channel_secret" {
  type      = string
  sensitive = true
}

variable "dev_owner_line_subs" {
  description = "Owners for seed-roster: comma list of LINE sub:Name."
  type        = string
  sensitive   = true
}

variable "easyslip_api_key" {
  description = "May be empty: verify-slip then answers 503."
  type        = string
  sensitive   = true
}

variable "turnstile_secret_key" {
  description = "May be empty: public request and ticket forms then answer 403 BOT_CHECK_FAILED (fail closed, DR-040)."
  type        = string
  sensitive   = true
}

variable "expo_access_token" {
  description = "May be empty: only needed with Expo enhanced push security."
  type        = string
  sensitive   = true
}
