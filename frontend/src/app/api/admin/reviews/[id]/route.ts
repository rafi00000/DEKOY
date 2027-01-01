import { proxyAdminRequest } from "@/lib/adminProxy";

export async function PATCH(request: Request, context: {params:Promise<{id:string}>}) {
  const {id} = await context.params;
  return proxyAdminRequest(`/admin/reviews/${encodeURIComponent(id)}`, {
    method:"PATCH", body:await request.json().catch(()=>null),
  });
}
