import multer from "fastify-multer";
export const storage = multer.diskStorage({
  destination: function (_req, _file, cb) {
    cb(null, "./uploads/.js");
  },
  filename: function (_req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + "-" + uniqueSuffix + "-" + file.originalname);
  },
});
