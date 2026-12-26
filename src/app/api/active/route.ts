import { withUser } from "@/lib/api";

/** An open page says that somebody is reading or typing. Being asked is all it takes: withUser notes it. */
export const POST = withUser(() => Promise.resolve(new Response(null, { status: 204 })));
