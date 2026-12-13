import "server-only";
import mongoose, { type Connection } from "mongoose";
import { env } from "@/config/server";
import { ensureMongoIndexes } from "./models";

const cached = globalThis as unknown as {
  salesMongoConnection?: Promise<Connection>;
};

export async function mongoConnection(): Promise<Connection> {
  if (!env.MONGODB_URI) throw new Error("MONGODB_URI is not configured.");
  if (!cached.salesMongoConnection) {
    cached.salesMongoConnection = (async () => {
      const connection = await mongoose
        .createConnection(env.MONGODB_URI!, {
          maxPoolSize: 10,
          serverSelectionTimeoutMS: 10000,
          autoIndex: false,
          autoCreate: false,
          bufferCommands: false,
        })
        .asPromise();
      try {
        const topology = await connection.db!.admin().command({ hello: 1 });
        if (!topology.setName && topology.msg !== "isdbgrid")
          throw new Error(
            "MongoDB must be a replica set or sharded cluster for booking transactions.",
          );
        await ensureMongoIndexes(connection);
        return connection;
      } catch (error) {
        await connection.close();
        throw error;
      }
    })();
    // A failed first connection must not poison this process permanently.
    void cached.salesMongoConnection.catch(() => {
      cached.salesMongoConnection = undefined;
    });
  }
  return cached.salesMongoConnection;
}
