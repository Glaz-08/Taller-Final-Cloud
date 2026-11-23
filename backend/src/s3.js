const {
  S3Client,
  PutObjectCommand,
  ListObjectsV2Command,
  GetObjectCommand,
} = require("@aws-sdk/client-s3");

const region = process.env.AWS_REGION || "us-east-1";
const endpoint = process.env.AWS_ENDPOINT_URL || "http://localhost:4566";
const bucketName = process.env.S3_BUCKET_NAME || "drive-files";

const s3Client = new S3Client({
  region,
  endpoint,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "test",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "test",
  },
});

async function uploadFile(key, buffer, contentType) {
  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    Body: buffer,
    ContentType: contentType,
  });
  await s3Client.send(command);
  return key;
}

async function listFiles(limit = 3) {
  const command = new ListObjectsV2Command({
    Bucket: bucketName,
  });
  const response = await s3Client.send(command);

  const files = (response.Contents || [])
    .map((obj) => ({
      key: obj.Key,
      name: obj.Key.split("/").pop(),
      size: obj.Size,
      lastModified: obj.LastModified,
    }))
    .sort((a, b) => new Date(b.lastModified) - new Date(a.lastModified))
    .slice(0, limit);

  return files;
}

async function getFile(key) {
  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: key,
  });
  const response = await s3Client.send(command);
  const filename = key.split("/").pop().replace(/^[0-9a-f-]{36}-/, "");

  return {
    body: response.Body,
    contentType: response.ContentType || "application/octet-stream",
    filename,
  };
}

module.exports = { uploadFile, listFiles, getFile, bucketName };
