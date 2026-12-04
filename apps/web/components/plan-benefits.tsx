import { Check } from "lucide-react";
import Card from "./ui/card";

export default function PlanBenefits({
  title = "Your plan benefits",
  benefits,
}: {
  title?: string;
  benefits: string[];
}) {
  if (benefits.length === 0) return null;
  return (
    <Card className="p-5">
      <h3 className="text-title text-ink">{title}</h3>
      <ul className="mt-3 space-y-1 text-body-sm text-ink">
        {benefits.map((benefit) => (
          <li key={benefit} className="flex gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-300" />
            {benefit}
          </li>
        ))}
      </ul>
    </Card>
  );
}