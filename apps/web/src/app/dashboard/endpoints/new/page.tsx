'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { endpointsApi } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Label } from '@/components/ui/Label';
import { Switch } from '@/components/ui/Switch';
import { ArrowLeft, Loader2 } from 'lucide-react';

export default function NewEndpointPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [formData, setFormData] = useState({
    name: '',
    destinationUrl: '',
    verifySignature: false,
    rateLimit: 100,
    rateLimitWindowMs: 60000,
  });

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.name.trim()) newErrors.name = 'Name is required';
    if (!formData.destinationUrl.trim()) newErrors.destinationUrl = 'Destination URL is required';
    else {
      try {
        new URL(formData.destinationUrl);
      } catch {
        newErrors.destinationUrl = 'Invalid URL format';
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setErrors({});

    try {
      const res = await endpointsApi.create({
        name: formData.name,
        destinationUrl: formData.destinationUrl,
        verifySignature: formData.verifySignature,
        rateLimit: formData.rateLimit,
        rateLimitWindowMs: formData.rateLimitWindowMs,
      });
      toast({ title: 'Endpoint created', description: `Secret: ${res.secret} (save this, it won't be shown again)`, variant: 'success' });
      router.push(`/dashboard/endpoints/${res.endpoint.id}`);
      router.refresh();
    } catch (error: any) {
      toast({ title: 'Failed to create endpoint', description: error.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/endpoints">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold">New Endpoint</h1>
          <p className="text-muted-foreground">Create a new webhook endpoint</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Endpoint Configuration</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <Input
              label="Name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              error={errors.name}
              placeholder="Stripe Webhooks"
              disabled={loading}
            />

            <Input
              label="Destination URL"
              value={formData.destinationUrl}
              onChange={(e) => setFormData({ ...formData, destinationUrl: e.target.value })}
              error={errors.destinationUrl}
              placeholder="https://your-api.com/webhooks"
              helperText="Where webhooks will be forwarded"
              disabled={loading}
            />

            <div className="grid gap-4 md:grid-cols-2">
              <Select
                label="Rate Limit (requests)"
                value={String(formData.rateLimit)}
                onChange={(e) => setFormData({ ...formData, rateLimit: Number(e.target.value) })}
                options={[
                  { value: '10', label: '10/min' },
                  { value: '50', label: '50/min' },
                  { value: '100', label: '100/min' },
                  { value: '500', label: '500/min' },
                  { value: '1000', label: '1000/min' },
                ]}
                disabled={loading}
              />

              <Select
                label="Rate Limit Window"
                value={String(formData.rateLimitWindowMs)}
                onChange={(e) => setFormData({ ...formData, rateLimitWindowMs: Number(e.target.value) })}
                options={[
                  { value: '60000', label: '1 minute' },
                  { value: '300000', label: '5 minutes' },
                  { value: '3600000', label: '1 hour' },
                ]}
                disabled={loading}
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="verifySignature">Verify Signature</Label>
                <p className="text-sm text-muted-foreground">Require HMAC SHA-256 signature on incoming webhooks</p>
              </div>
              <Switch
                id="verifySignature"
                checked={formData.verifySignature}
                onCheckedChange={(checked) => setFormData({ ...formData, verifySignature: checked })}
                disabled={loading}
              />
            </div>

            <div className="flex justify-end gap-4 pt-4 border-t">
              <Link href="/dashboard/endpoints">
                <Button type="button" variant="outline" disabled={loading}>
                  Cancel
                </Button>
              </Link>
              <Button type="submit" loading={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create Endpoint'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}