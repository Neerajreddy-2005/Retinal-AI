import { Link } from "react-router-dom";
import PageTop from "@/components/PageTop";

const NotFound = () => (
  <PageTop title="Page not found">
    There is nothing at this address. <Link className="link text-foam" to="/">Go to the screening page</Link>
  </PageTop>
);

export default NotFound;
