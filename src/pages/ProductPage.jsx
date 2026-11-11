import { useParams, Link } from "react-router";
import { ArrowLeft } from "lucide-react";
import ProductDetails from "../components/product/ProductDetails";
export default function ProductPage({ products, loading }) {
  const { id } = useParams();
  const product = products.find((p) => p.id === id);
  return (
    <div className="container product-page">
      <Link className="back-link" to="/shop">
        <ArrowLeft size={16} />
        Back to the store
      </Link>
      {loading ? (
        <div className="empty-results" role="status">
          Loading your next favorite…
        </div>
      ) : product ? (
        <ProductDetails product={product} />
      ) : (
        <div className="empty-results">
          <h1>We couldn’t find that product.</h1>
          <Link className="button button-navy" to="/shop">
            Explore the store
          </Link>
        </div>
      )}
    </div>
  );
}
