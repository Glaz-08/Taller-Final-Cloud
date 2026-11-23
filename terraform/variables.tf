variable "aws_access_key" {
  description = "AWS access key for LocalStack"
  type        = string
  default     = "test"
}

variable "aws_secret_key" {
  description = "AWS secret key for LocalStack"
  type        = string
  default     = "test"
}

variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "us-east-1"
}

variable "localstack_endpoint" {
  description = "LocalStack endpoint URL"
  type        = string
  default     = "http://localhost.localstack.cloud:4566"
}

variable "bucket_name" {
  description = "Name of the S3 bucket for file storage"
  type        = string
  default     = "drive-files"
}

variable "upload_queue_name" {
  description = "SQS queue name for file uploads"
  type        = string
  default     = "drive-uploads"
}
