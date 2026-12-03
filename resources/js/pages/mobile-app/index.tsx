import { PageTemplate } from '@/components/page-template';
import MobileAppAdmin from '@/components/mobile-app/mobile-app-admin';
import MobileAppDownload from '@/components/mobile-app/mobile-app-download';
import type { MobileAppInfo } from '@/components/mobile-app/types';
import { usePage } from '@inertiajs/react';

export default function MobileAppPage() {
    const { isSuperAdmin, app, uploadLimitMb } = usePage().props as unknown as {
        isSuperAdmin: boolean;
        app: MobileAppInfo;
        uploadLimitMb: number | null;
    };

    return (
        <PageTemplate
            title="Application mobile"
            description={
                isSuperAdmin
                    ? 'Publiez l’application vendeur Android et ses mises à jour.'
                    : 'Gérez votre boutique depuis votre téléphone Android.'
            }
            url="/mobile-app"
            breadcrumbs={[
                { title: 'Tableau de bord', href: route('dashboard') },
                { title: 'Application mobile', href: route('mobile-app.index') },
            ]}
        >
            {isSuperAdmin ? <MobileAppAdmin app={app} uploadLimitMb={uploadLimitMb} /> : <MobileAppDownload app={app} />}
        </PageTemplate>
    );
}
