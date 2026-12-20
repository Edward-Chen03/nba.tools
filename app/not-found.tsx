import Link from "next/link";

export default function NotFound() {
  return <div><h1>Page not found</h1><p style={{ marginTop: 12 }}>There is nothing at this address. Try the <Link href="/players">player list</Link>.</p></div>;
}
