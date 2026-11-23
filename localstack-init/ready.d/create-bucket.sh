#!/bin/bash
awslocal s3 mb s3://drive-files 2>/dev/null || true
awslocal s3api put-bucket-versioning --bucket drive-files --versioning-configuration Status=Enabled
