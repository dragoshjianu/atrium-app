import { getTranslations } from "next-intl/server";

import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

// The pages of a list, 25 rows each, through `?page=` (docs/app.md, L9). Nothing when there is one page.
export async function ListPagination({ page, pages }: { page: number; pages: number }) {
  if (pages <= 1) return null;
  const tc = await getTranslations("common");
  return (
    <Pagination>
      <PaginationContent>
        {page > 1 && (
          <PaginationItem>
            <PaginationPrevious href={`?page=${page - 1}`} text={tc("previous")} />
          </PaginationItem>
        )}
        <PaginationItem className="px-2 text-sm text-muted-foreground">{tc("page", { page, pages })}</PaginationItem>
        {page < pages && (
          <PaginationItem>
            <PaginationNext href={`?page=${page + 1}`} text={tc("next")} />
          </PaginationItem>
        )}
      </PaginationContent>
    </Pagination>
  );
}
