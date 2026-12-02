const router = require("express").Router();

const businessController = require("../controllers/businessController");
const {
  authMiddleware,
  verifyInternalToken,
} = require("../middleware/authMiddleware");

router.post("/internal/businesses", verifyInternalToken, businessController.createBusiness);
router.get("/api/businesses/me", authMiddleware, businessController.getMyBusiness);
router.put("/api/businesses/me", authMiddleware, businessController.updateMyBusiness);

module.exports = router;
