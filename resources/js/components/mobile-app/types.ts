export interface MobileAppInfo {
    enabled: boolean;
    version_name: string;
    version_code: number;
    notes: string[];
    force: boolean;
    apk_path: string;
    external_url: string;
    apk_url: string;
    download_url: string;
    size_mb: number | null;
    released_at: string | null;
    downloads: number;
}
