import { toast } from "sonner";

export async function query<T>(
  promise: PromiseLike<{ data: T | null; error: any }>
): Promise<T | null> {
  const { data, error } = await promise;
  if (error) {
    toast.error("Dit lukte niet. Controleer je verbinding en probeer het opnieuw.");
    console.error(error);
    return null;
  }
  return data;
}

export async function mutate(
  promise: PromiseLike<{ error: any }>
): Promise<boolean> {
  const { error } = await promise;
  if (error) {
    toast.error("Dit lukte niet. Controleer je verbinding en probeer het opnieuw.");
    console.error(error);
    return false;
  }
  return true;
}
