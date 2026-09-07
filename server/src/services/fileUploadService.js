const { Readable } = require("stream");
const { getExecutableBucket } = require("../config/gridfs");

// Low-level GridFS mechanics only - no project/business knowledge here.
// projectService owns the rules for which project type accepts what file.

function storeFile({ buffer, filename, contentType }) {
  return new Promise((resolve, reject) => {
    const uploadStream = getExecutableBucket().openUploadStream(filename, { contentType });
    uploadStream.on("error", reject);
    uploadStream.on("finish", () => resolve(uploadStream.id));
    Readable.from(buffer).pipe(uploadStream);
  });
}

function openDownloadStream(gridFsId) {
  return getExecutableBucket().openDownloadStream(gridFsId);
}

async function deleteFile(gridFsId) {
  try {
    await getExecutableBucket().delete(gridFsId);
  } catch (error) {
    // Already-missing files aren't worth failing the caller's operation
    // over (e.g. a previous delete that partially succeeded).
    console.error(`Failed to delete GridFS file ${gridFsId}:`, error.message);
  }
}

module.exports = { storeFile, openDownloadStream, deleteFile };
