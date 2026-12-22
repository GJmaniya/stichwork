export function getServerSideProps({req,res}) {
  res.setHeader("Cache-Control","no-store");
  if (["localhost:5000","127.0.0.1:5000"].includes(req.headers.host)) {
    return {redirect:{destination:"http://127.0.0.1:5011/admin",permanent:false}};
  }
  return {notFound:true};
}

export default function AdminEntry() { return null; }
