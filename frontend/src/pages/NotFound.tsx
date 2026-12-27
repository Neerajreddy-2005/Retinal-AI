import { Link } from "react-router-dom";

const NotFound = () => (
  <div className="page py-8">
    <h1 className="text-title font-semibold">Page not found</h1>
    <p className="mt-2">
      There is nothing at this address. <Link className="link" to="/">Go to the screening page</Link>
    </p>
  </div>
);

export default NotFound;
