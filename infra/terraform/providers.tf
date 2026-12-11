# Credentials come from AWS_PROFILE (bar-dev) — no keys in code.
provider "aws" {
  region = local.region

  default_tags {
    tags = {
      Project   = "bar"
      Env       = "dev"
      ManagedBy = "terraform"
    }
  }
}

data "aws_caller_identity" "current" {}

locals {
  region = "ap-southeast-1"
  name   = "bar-dev"
  azs    = ["ap-southeast-1a", "ap-southeast-1b"]
}
