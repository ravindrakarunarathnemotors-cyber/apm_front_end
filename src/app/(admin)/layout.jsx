import dynamic from 'next/dynamic';
import Footer from '@/components/layout/Footer';
import FallbackLoading from '@/components/FallbackLoading';
import { Suspense } from 'react';
import AuthProtectionWrapper from '@/components/wrappers/AuthProtectionWrapper';
import StoresRequestToast from '@/components/StoresRequestToast';
const TopNavigationBar = dynamic(() => import('@/components/layout/TopNavigationBar'));
const VerticalNavigationBar = dynamic(() => import('@/components/layout/VerticalNavigationBar'));
const AdminLayout = ({
  children
}) => {
  return <AuthProtectionWrapper>
      <Suspense>
        <TopNavigationBar />
      </Suspense>

      <Suspense fallback={<FallbackLoading />}>
        <VerticalNavigationBar />
      </Suspense>

      {/* Inventory users only (the server decides): dismissible "new spare part request" cards on every page */}
      <StoresRequestToast />

      <div className="page-wrapper">
        <div className="page-content">
          <div className="container-fluid" style={{ maxWidth: 1400 }}>
            <Suspense>{children}</Suspense>
          </div>
          <Footer />
        </div>
      </div>
    </AuthProtectionWrapper>;
};
export default AdminLayout;