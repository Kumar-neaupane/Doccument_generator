const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "../.env") });

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

const connectDB = require("./db");
const businessRoutes = require("./routes/businessRoutes");

const parseAllowedOrigins = (value) => {
  const origins = [...new Set(String(value || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean))];

  return origins.length > 0 ? origins : ["http://localhost:5173"];
};

const app = express();
const PORT = process.env.PORT || 5002;
const allowedOrigins = parseAllowedOrigins(process.env.FRONTEND_URL);

app.use(helmet());
app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100
}));

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    service: "Business Service",
    message: "Service is running"
  });
});

app.use(businessRoutes);

const startServer = async () => {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log(`Business Service listening on port ${PORT}`);
    });
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
};

startServer();
