const {
  SQSClient,
  SendMessageCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  GetQueueUrlCommand,
} = require("@aws-sdk/client-sqs");

const region = process.env.AWS_REGION || "us-east-1";
const endpoint = process.env.AWS_ENDPOINT_URL || "http://localhost:4566";
const queueName = process.env.SQS_QUEUE_NAME || "drive-uploads";

const sqsClient = new SQSClient({
  region,
  endpoint,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "test",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "test",
  },
});

let cachedQueueUrl = process.env.SQS_QUEUE_URL || null;

async function getQueueUrl() {
  if (cachedQueueUrl) return cachedQueueUrl;

  const response = await sqsClient.send(
    new GetQueueUrlCommand({ QueueName: queueName })
  );
  cachedQueueUrl = response.QueueUrl;
  return cachedQueueUrl;
}

async function enqueueUpload(message) {
  const QueueUrl = await getQueueUrl();
  await sqsClient.send(
    new SendMessageCommand({
      QueueUrl,
      MessageBody: JSON.stringify(message),
    })
  );
}

async function receiveUploads(maxMessages = 1) {
  const QueueUrl = await getQueueUrl();
  const response = await sqsClient.send(
    new ReceiveMessageCommand({
      QueueUrl,
      MaxNumberOfMessages: maxMessages,
      WaitTimeSeconds: 5,
      VisibilityTimeout: 60,
    })
  );
  return response.Messages || [];
}

async function deleteMessage(receiptHandle) {
  const QueueUrl = await getQueueUrl();
  await sqsClient.send(
    new DeleteMessageCommand({
      QueueUrl,
      ReceiptHandle: receiptHandle,
    })
  );
}

module.exports = {
  enqueueUpload,
  receiveUploads,
  deleteMessage,
  queueName,
};
