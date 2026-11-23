#!/bin/bash
set -e

awslocal s3 mb s3://drive-files 2>/dev/null || true
awslocal s3api put-bucket-versioning \
  --bucket drive-files \
  --versioning-configuration Status=Enabled

awslocal sqs create-queue --queue-name drive-uploads 2>/dev/null || true

echo "LocalStack init: bucket drive-files and queue drive-uploads ready"
