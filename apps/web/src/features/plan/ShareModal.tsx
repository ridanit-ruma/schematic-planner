import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { useT } from '@/i18n';
import { plans } from '@/lib/api';

/** The read-only link to a plan, once made: copy it, or stop sharing. */
export function ShareModal({
  planId,
  url,
  onClose,
}: {
  planId: string;
  url: string | null;
  onClose: () => void;
}) {
  const t = useT();
  return (
    <Modal
      open={url !== null}
      onOpenChange={(open) => !open && onClose()}
      title={t.plan.page.shareTitle}
      description={t.plan.page.shareDescription}
    >
      <div className="space-y-3">
        <Input readOnly value={url ?? ''} onFocus={(event) => event.target.select()} />
        <div className="flex justify-end gap-2">
          <Button
            variant="danger"
            onClick={() => {
              void plans.unshare(planId);
              onClose();
            }}
          >
            {t.plan.page.stopSharing}
          </Button>
          <Button variant="primary" onClick={() => void navigator.clipboard.writeText(url ?? '')}>
            {t.plan.page.copyLink}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
