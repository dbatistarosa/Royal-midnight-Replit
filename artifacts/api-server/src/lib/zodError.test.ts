import { expect, it } from "vitest";
import { z } from "zod";
import { formatZodError } from "./zodError.js";

const schema = z.object({ email: z.string().email("Enter a valid email") });
const message = (body: unknown) => formatZodError(schema.safeParse(body).error!);

it("tells a person which field is missing, in plain words", () => {
  expect(message({})).toBe("email: Required");
});
it("keeps the message written for the field", () => {
  expect(message({ email: "nope" })).toBe("email: Enter a valid email");
});
