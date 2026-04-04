declare module "cloudinary" {
  export const v2: {
    config(config: {
      cloud_name: string;
      api_key: string;
      api_secret: string;
      secure?: boolean;
    }): void;
    uploader: {
      upload(
        file: string,
        options?: Record<string, unknown>,
      ): Promise<{
        secure_url?: string | null;
        public_id?: string | null;
        resource_type?: string | null;
        bytes?: number;
        format?: string | null;
      }>;
    };
  };
}
