import { Navigate, useParams } from 'react-router-dom';
export default function CategoryPage() {
  const { category } = useParams();
  return <Navigate replace to={'/menu?collection=' + encodeURIComponent(category)} />;
}
