import { productExecutors } from "./products.js";
import { customerExecutors } from "./customers.js";
import { orderExecutors } from "./orders.js";
import { draftExecutors } from "./draft.js";
import { listMongoReadCollections, runMongoRead } from "../mongoRead.js";

export const internalExecutors = {
  ...productExecutors,
  ...customerExecutors,
  ...orderExecutors,
  ...draftExecutors,
  async midcsi_data_query(args) {
    if (!args?.collection) {
      return {
        error: "collection wajib",
        collections: listMongoReadCollections().map((item) => item.name),
      };
    }
    return runMongoRead(args);
  },
};
