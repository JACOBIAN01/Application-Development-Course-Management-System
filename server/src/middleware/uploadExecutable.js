const multer = require("multer");
const AppError = require("../utils/AppError");

const MAX_EXECUTABLE_SIZE_BYTES = 50 * 1024 * 1024;

// Memory storage - Render has no persistent disk, so the file is buffered
// in-process and sent straight to build storage (fileUploadService),
// never written to local disk.
const uploadExecutable = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_EXECUTABLE_SIZE_BYTES, files: 1 },
});

// Multer's own errors (e.g. LIMIT_FILE_SIZE) are thrown inside the multer
// middleware itself, not inside the controller's try/catch, so they need
// this dedicated 4-arg error handler placed right after it in the route.
function handleUploadErrors(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return next(new AppError("File is too large. Maximum size is 50MB.", 400));
    }
    return next(new AppError("Unable to process the uploaded file.", 400));
  }
  next(err);
}

module.exports = { uploadExecutable, handleUploadErrors };
