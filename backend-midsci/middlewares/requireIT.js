/**
 * Must run after authenticate. Only LDAP users with description === "IT"
 * may mutate MIDCSI console settings.
 */
export default function requireIT(req, res, next) {
  const description = req.user?.description;
  if (description !== "IT") {
    return res.status(403).json({
      message: "Hanya user IT yang boleh mengubah data MIDCSI.",
    });
  }
  return next();
}
