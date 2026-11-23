terraform {
  required_version = ">= 1.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  access_key                  = var.aws_access_key
  secret_key                  = var.aws_secret_key
  region                      = var.aws_region
  s3_use_path_style           = true
  skip_credentials_validation = true
  skip_metadata_api_check     = true
  skip_requesting_account_id  = true

  endpoints {
    s3  = var.localstack_endpoint
    sqs = var.localstack_endpoint
  }
}

resource "aws_s3_bucket" "drive_bucket" {
  bucket = var.bucket_name

  tags = {
    Name        = "Drive Files Bucket"
    Environment = "local"
    ManagedBy   = "terraform"
  }
}

resource "aws_s3_bucket_versioning" "drive_bucket_versioning" {
  bucket = aws_s3_bucket.drive_bucket.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_sqs_queue" "upload_queue" {
  name                       = var.upload_queue_name
  visibility_timeout_seconds = 120
  message_retention_seconds  = 86400

  tags = {
    Name        = "Drive Upload Queue"
    Environment = "local"
    ManagedBy   = "terraform"
  }
}
