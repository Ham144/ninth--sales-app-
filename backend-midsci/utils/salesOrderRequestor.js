import mongoose from "mongoose";

export function requestorLookup(user) {
  const id = user?._id;
  if (id && mongoose.isValidObjectId(id)) return { by: "id", id: String(id) };
  const username = String(user?.username || "").trim().toLowerCase();
  if (!username) return null;
  return { by: "username", username };
}
