const fs = require("fs");
const { receiveUploads, deleteMessage } = require("./sqs");
const { uploadFromPath } = require("./s3");
const { getJob, updateJob, createFileItem } = require("./store");

let running = false;

async function processMessage(message) {
  const body = JSON.parse(message.Body);
  const { jobId } = body;
  const job = getJob(jobId);

  if (!job) {
    await deleteMessage(message.ReceiptHandle);
    return;
  }

  if (job.status === "cancelled") {
    if (job.tempPath && fs.existsSync(job.tempPath)) {
      fs.unlinkSync(job.tempPath);
    }
    await deleteMessage(message.ReceiptHandle);
    return;
  }

  updateJob(jobId, { status: "processing" });

  try {
    await uploadFromPath(job.s3Key, job.tempPath, job.mimeType);

    const item = createFileItem({
      id: job.itemId,
      name: job.originalName,
      parentId: job.parentId,
      ownerId: job.ownerId,
      s3Key: job.s3Key,
      size: job.size,
      mimeType: job.mimeType,
    });

    if (job.tempPath && fs.existsSync(job.tempPath)) {
      fs.unlinkSync(job.tempPath);
    }

    updateJob(jobId, {
      status: "completed",
      itemId: item.id,
      completedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error(`Error procesando job ${jobId}:`, error.message);
    updateJob(jobId, {
      status: "failed",
      error: error.message,
    });
  }

  await deleteMessage(message.ReceiptHandle);
}

async function pollOnce() {
  try {
    const messages = await receiveUploads(1);
    for (const message of messages) {
      await processMessage(message);
    }
  } catch (error) {
    console.error("Error en worker SQS:", error.message);
  }
}

function startWorker() {
  if (running) return;
  running = true;
  console.log("Worker SQS iniciado (cola de cargas)");

  const loop = async () => {
    while (running) {
      await pollOnce();
    }
  };

  loop();
}

function stopWorker() {
  running = false;
}

module.exports = { startWorker, stopWorker };
