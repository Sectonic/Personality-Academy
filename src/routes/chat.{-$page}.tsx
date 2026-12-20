import { createFileRoute, redirect } from '@tanstack/react-router'
import { privateHeaders } from '../seo'

// Bookmarked workspace pages and private thread links keep their destination.
export const Route = createFileRoute('/chat/{-$page}')({
  beforeLoad: ({ location }) => {
    throw redirect({
      href: location.pathname.replace(/^\/chat/, '/app') + location.searchStr + (location.hash ? '#' + location.hash : ''),
      statusCode: 308,
      headers: privateHeaders,
      replace: true,
    })
  },
})
