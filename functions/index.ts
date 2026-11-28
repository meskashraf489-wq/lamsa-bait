// @ts-nocheck — الوحدات المحقونة (_qoder) متاحة وقت النشر فقط.
import { createDatabaseClient, createSiteContext, errorResponse, BackendError } from "./_qoder/backend.mjs";
import * as storageModule from "./_qoder/storage.mjs";
import { application } from "./routes.mjs";

const storage =
  typeof storageModule.createStorageClient === "function"
    ? storageModule.createStorageClient()
    : storageModule.storage;

const handle = application({
  db: createDatabaseClient(),
  storage,
  BackendError,
});

Deno.serve(async (request) => {
  let context;
  try {
    context = createSiteContext(request);
    return await handle(context);
  } catch (error) {
    return errorResponse(error, context?.requestId);
  }
});
