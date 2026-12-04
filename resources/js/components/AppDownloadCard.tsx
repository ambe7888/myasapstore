import React from 'react';
import { Download, Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** "Get the seller Android app" section of the landing page. */
export default function AppDownloadCard() {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center gap-5 rounded-2xl bg-gradient-to-br from-[#12805a] to-[#0b4d36] p-8 text-white sm:flex-row sm:p-10">
      <img src={`${(window as any).appSettings?.baseUrl || ''}/images/app-vendeur-icon.png`} alt="" className="h-24 w-24 rounded-2xl shadow-lg" />
      <div className="flex-1 text-center sm:text-left">
        <h2 className="text-2xl font-bold sm:text-3xl">{t('Gérez votre boutique depuis votre téléphone')}</h2>
        <p className="mt-2 text-base text-green-100">
          {t('Commandes, produits, livraison et notifications dans l’application vendeur.')}
        </p>
        <p className="mt-2 flex items-center justify-center gap-2 text-sm text-green-200 sm:justify-start">
          <Smartphone className="h-4 w-4" />
          {t('Pour Android. Autorisez l’installation depuis votre navigateur si le téléphone le demande.')}
        </p>
      </div>
      <a href={route('mobile-app.download')} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-[#0b4d36] shadow hover:bg-green-50">
        <Download className="h-5 w-5" />
        {t('Télécharger l’application')}
      </a>
    </div>
  );
}
