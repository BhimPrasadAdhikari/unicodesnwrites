import { robinArticle } from './article';
import RobinMotion from './RobinMotion';
import './robin.css';

/** The whole launch article, with its videos, films, charts and drawings, for use inside any page layout. */
export default function RobinArticle() {
  return (
    <RobinMotion>
      <div className="robin" dangerouslySetInnerHTML={{ __html: robinArticle }} />
    </RobinMotion>
  );
}
