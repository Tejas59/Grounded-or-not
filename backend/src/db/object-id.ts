import { Types } from "mongoose";

export const isObjectId = (id: string): boolean => Types.ObjectId.isValid(id) && String(new Types.ObjectId(id)) === id;
