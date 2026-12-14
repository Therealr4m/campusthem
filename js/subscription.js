import { supabase } from "./supabase.js";

export async function verifySubscription() {
  const { data, error } = await supabase.functions.invoke("learning-engine", {
    body: { action: "check_access" }
  });
  if (error) throw error;
  if (typeof data?.allowed !== "boolean") throw new Error("Invalid subscription response.");
  return data.allowed;
}