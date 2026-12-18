import { QueryClient } from '@tanstack/react-query'

/** Single app-wide cache, shared with the auth store so it can be wiped when the account changes. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
    },
  },
})
