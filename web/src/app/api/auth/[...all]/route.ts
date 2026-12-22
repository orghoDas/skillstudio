import { auth } from "@/auth/server";

const handler = (request: Request) => auth().handler(request);

export { handler as GET, handler as POST };
