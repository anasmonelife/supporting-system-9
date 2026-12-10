import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface PanchayathRecord {
  id: string;
  name: string;
  district: string;
  ward_count: number;
  is_active: boolean;
  is_demo: boolean;
}

export const categoriesQueryOptions = queryOptions({
  queryKey: ["backoffice", "categories"],
  staleTime: 60_000,
  queryFn: async () => {
    const { data, error } = await supabase
      .from("job_categories")
      .select("id, name, description, is_active, is_demo, created_at, updated_at")
      .order("name");
    if (error) throw new Error("Could not load job categories.");
    return data;
  },
});

export const locationsQueryOptions = queryOptions({
  queryKey: ["backoffice", "locations"],
  staleTime: 300_000, // 5 minutes cache
  queryFn: async () => {
    const { data, error } = await supabase
      .from("panchayaths")
      .select("id, name, district, ward_count, is_active, is_demo")
      .order("name");

    if (error) {
      throw new Error("Could not load panchayaths.");
    }

    return {
      panchayaths: (data ?? []).map((p) => ({
        ...p,
        ward_count: p.ward_count ?? 1,
      })) as PanchayathRecord[],
    };
  },
});
