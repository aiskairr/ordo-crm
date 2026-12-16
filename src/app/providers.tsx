"use client";

import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { getErrorText, isUnauthorizedError } from "@/src/fsd/shared/lib/errors";
import { ToastProvider, useToast } from "@/src/fsd/shared/ui/toast";

type ShowToast = ReturnType<typeof useToast>["showToast"];

function createQueryClient(showToast: ShowToast) {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        // Ошибки входа показывает сам экран (AuthRequired), тост не нужен.
        if (isUnauthorizedError(error)) return;
        showToast({
          tone: "error",
          title: "Не удалось загрузить данные",
          description: getErrorText(error),
        });
      },
    }),
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

function QueryProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [queryClient] = useState(() => createQueryClient(showToast));

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <QueryProvider>{children}</QueryProvider>
    </ToastProvider>
  );
}
