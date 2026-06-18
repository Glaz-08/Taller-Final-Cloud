output "bucket_name" {
  description = "Name of the created S3 bucket"
  value       = aws_s3_bucket.drive_bucket.id
}

output "bucket_arn" {
  description = "ARN of the created S3 bucket"
  value       = aws_s3_bucket.drive_bucket.arn
}

output "s3_endpoint" {
  description = "LocalStack S3 endpoint"
  value       = var.localstack_endpoint
}
