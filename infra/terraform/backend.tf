# The bucket (bar-tfstate-<account_id>) is passed by scripts/apply.sh init as partial
# config, so no account id lives in Git. Backend blocks cannot read variables.
terraform {
  backend "s3" {
    key          = "dev/terraform.tfstate"
    region       = "ap-southeast-1"
    encrypt      = true
    use_lockfile = true
  }
}
