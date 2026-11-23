output "bucket_name" {
  description = "Name of the created S3 bucket"
  value       = aws_s3_bucket.drive_bucket.id
}

output "bucket_arn" {
  description = "ARN of the created S3 bucket"
  value       = aws_s3_bucket.drive_bucket.arn
}

output "upload_queue_url" {
  description = "URL of the SQS upload queue"
  value       = aws_sqs_queue.upload_queue.url
}

output "upload_queue_name" {
  description = "Name of the SQS upload queue"
  value       = aws_sqs_queue.upload_queue.name
}

output "s3_endpoint" {
  description = "LocalStack endpoint"
  value       = var.localstack_endpoint
}
