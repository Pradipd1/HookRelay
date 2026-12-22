'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { endpointsApi } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { Dialog, DialogTrigger } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Switch } from '@/components/ui/Switch';
import { Label } from '@/components/ui/Label';
import { copyToClipboard, formatRelativeTime, cn } from '@/lib/utils';
import { Edit, Copy, Trash2, ExternalLink, Key, Loader2, Eye, EyeOff, RotateCcw } from 'lucide-react';

interface Endpoint {
  id: string;
  name: string;
  slug: string;
  destinationUrl: string;
  verifySignature: boolean;
  paused: boolean;
  rateLimit: number;
  rateLimitWindowMs: number;
  createdAt: string;
  updatedAt: string;
}

export default function EndpointDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const [endpoint, setEndpoint] = useState<Endpoint | null>(null);
  const [loading, setLoading] = useState(true);
  const [secret, setSecret] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    destinationUrl: '',
    verifySignature: false,
    rateLimit: 100,
    rateLimitWindowMs: 60000,
    paused: false,
  });
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const fetchEndpoint = async () => {
    try {
      const res = await endpointsApi.get(params.id as string);
      setEndpoint(res.endpoint);
      setEditForm({
        name: res.endpoint.name,
        destinationUrl: res.endpoint.destinationUrl,
        verifySignature: res.endpoint.verifySignature,
        rateLimit: res.endpoint.rateLimit,
        rateLimitWindowMs: res.endpoint.rateLimitWindowMs,
        paused: res.endpoint.paused,
      });
    } catch (error) {
      toast({ title: 'Failed to load endpoint', variant: 'destructive' });
      router.push('/dashboard/endpoints');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEndpoint();
  }, [params.id]);

  const handleCopy = async (text: string) => {
    await copyToClipboard(text);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const handleRevealSecret = async () => {
    try {
      const res = await endpointsApi.getSecret(params.id as string);
      setSecret(res.secret);
      setShowSecret(true);
    } catch (error) {
      toast({ title: 'Failed to load secret', variant: 'destructive' });
    }
  };

  const handleRotateSecret = async () => {
    if (!confirm('This will invalidate the current secret. Continue?')) return;
    try {
      const res = await endpointsApi.rotateSecret(params.id as string);
      setSecret(res.secret);
      setShowSecret(true);
      toast({ title: 'Secret rotated', variant: 'success' });
      fetchEndpoint();
    } catch (error) {
      toast({ title: 'Failed to rotate secret', variant: 'destructive' });
    }
  };

  const handleSave = async () => {
    const newErrors: Record<string, string> = {};
    if (!editForm.name.trim()) newErrors.name = 'Name is required';
    if (!editForm.destinationUrl.trim()) newErrors.destinationUrl = 'Destination URL is required';
    else {
      try { new URL(editForm.destinationUrl); } catch { newErrors.destinationUrl = 'Invalid URL'; }
    }
    setEditErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setSaving(true);
    try {
      await endpointsApi.update(params.id as string, editForm);
      toast({ title: 'Endpoint updated', variant: 'success' });
      setEditMode(false);
      fetchEndpoint();
    } catch (error: any) {
      toast({ title: 'Failed to update', description: error.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this endpoint? This cannot be undone.')) return;
    setDeleting(true);
    try {
      await endpointsApi.delete(params.id as string);
      toast({ title: 'Endpoint deleted', variant: 'success' });
      router.push('/dashboard/endpoints');
      router.refresh();
    } catch (error) {
      toast({ title: 'Failed to delete', variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  };

  const ingestUrl = endpoint ? `${window.location.origin}/in/${endpoint.slug}` : '';

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="animate-pulse h-8 bg-muted rounded w-1/4" />
        <Card><CardContent className="pt-6 h-64 bg-muted/50" /></Card>
      </div>
    );
  }

  if (!endpoint) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/dashboard/endpoints" className="text-sm text-muted-foreground hover:underline mb-2 inline-block">
            ← Back to Endpoints
          </Link>
          <h1 className="text-3xl font-bold">{endpoint.name}</h1>
          <p className="text-muted-foreground">Created {formatRelativeTime(endpoint.createdAt)}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setEditMode(true)}>
            <Edit className="h-4 w-4 mr-2" />
            Edit
          </Button>
          <DialogTrigger asChild>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />}
              Delete
            </Button>
          </DialogTrigger>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Tabs defaultValue="details" className="w-full">
            <TabsList>
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="security">Security</TabsTrigger>
            </TabsList>

            <TabsContent value="details" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Configuration</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <Label>Ingest URL</Label>
                      <div className="flex items-center gap-2 mt-1">
                        <code className="flex-1 text-sm bg-muted px-3 py-2 rounded font-mono truncate">{ingestUrl}</code>
                        <Button variant="ghost" size="sm" onClick={() => handleCopy(ingestUrl)}>
                          {copySuccess ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>
                    <div>
                      <Label>Destination URL</Label>
                      <a href={endpoint.destinationUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline flex items-center gap-1 mt-1">
                        {endpoint.destinationUrl}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <div>
                      <Label>Rate Limit</Label>
                      <p className="mt-1">{endpoint.rateLimit} req / {endpoint.rateLimitWindowMs / 1000}s</p>
                    </div>
                    <div>
                      <Label>Signature Verification</Label>
                      <div className="flex items-center gap-2 mt-1">
                        {endpoint.verifySignature ? (
                          <Badge variant="success">Enabled</Badge>
                        ) : (
                          <Badge variant="secondary">Disabled</Badge>
                        )}
                      </div>
                    </div>
                    <div>
                      <Label>Status</Label>
                      <div className="flex items-center gap-2 mt-1">
                        {endpoint.paused ? (
                          <Badge variant="secondary">Paused</Badge>
                        ) : (
                          <Badge variant="success">Active</Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="security" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Key className="h-5 w-5" />
                    Signing Secret
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label>Secret (shown once)</Label>
                    <div className="flex items-center gap-2 mt-1">
                      {showSecret && secret ? (
                        <>
                          <code className="flex-1 text-sm bg-muted px-3 py-2 rounded font-mono">{secret}</code>
                          <Button variant="ghost" size="sm" onClick={() => handleCopy(secret!)}>
                            {copySuccess ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setShowSecret(false)}>
                            <EyeOff className="h-4 w-4" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button variant="outline" onClick={handleRevealSecret}>
                            <Eye className="h-4 w-4 mr-2" />
                            Reveal Secret
                          </Button>
                          <p className="text-sm text-muted-foreground ml-8">Click to reveal the secret (only shown once)</p>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="border-t pt-4">
                    <Button variant="outline" onClick={handleRotateSecret}>
                      <RotateCcw className="h-4 w-4 mr-2" />
                      Rotate Secret
                    </Button>
                    <p className="text-sm text-muted-foreground mt-2">Generates a new secret and invalidates the old one immediately.</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Rate Limiting</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    Current limit: {endpoint.rateLimit} requests per {endpoint.rateLimitWindowMs / 1000} seconds.
                    Excess requests will receive a 429 response.
                  </p>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Link href={`/dashboard/events?endpointId=${endpoint.id}`}>
                <Button variant="outline" className="w-full justify-start gap-2">
                  <RotateCcw className="h-4 w-4" />
                  View Events
                </Button>
              </Link>
              <Button variant="outline" className="w-full justify-start gap-2" onClick={() => handleCopy(ingestUrl)}>
                <Copy className="h-4 w-4" />
                Copy Ingest URL
              </Button>
              <a href={endpoint.destinationUrl} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" className="w-full justify-start gap-2">
                  <ExternalLink className="h-4 w-4" />
                  Test Destination
                </Button>
              </a>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Test Webhook</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Send a test webhook to verify your endpoint configuration.
              </p>
              <pre className="bg-muted p-3 rounded text-xs overflow-auto max-h-40">
{`curl -X POST ${ingestUrl} \
  -H "Content-Type: application/json" \
  -d '{"test": true, "timestamp": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'}"'`}
              </pre>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={editMode} onOpenChange={setEditMode}>
        <div className="fixed inset-0 z-50 bg-black/50 animate-fade-in" onClick={() => setEditMode(false)} />
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="relative w-full max-w-md rounded-lg bg-card p-6 shadow-lg animate-slide-up">
            <button onClick={() => setEditMode(false)} className="absolute right-4 top-4">
              <X className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-semibold mb-4">Edit Endpoint</h2>
            <form onSubmit={(e) => { e.preventDefault(); handleSave(); }} className="space-y-4">
              <Input
                label="Name"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                error={editErrors.name}
                disabled={saving}
              />
              <Input
                label="Destination URL"
                value={editForm.destinationUrl}
                onChange={(e) => setEditForm({ ...editForm, destinationUrl: e.target.value })}
                error={editErrors.destinationUrl}
                disabled={saving}
              />
              <div className="grid gap-4 md:grid-cols-2">
                <Select
                  label="Rate Limit"
                  value={String(editForm.rateLimit)}
                  onChange={(e) => setEditForm({ ...editForm, rateLimit: Number(e.target.value) })}
                  options={[
                    { value: '10', label: '10/min' },
                    { value: '50', label: '50/min' },
                    { value: '100', label: '100/min' },
                    { value: '500', label: '500/min' },
                    { value: '1000', label: '1000/min' },
                  ]}
                  disabled={saving}
                />
                <Select
                  label="Window"
                  value={String(editForm.rateLimitWindowMs)}
                  onChange={(e) => setEditForm({ ...editForm, rateLimitWindowMs: Number(e.target.value) })}
                  options={[
                    { value: '60000', label: '1 minute' },
                    { value: '300000', label: '5 minutes' },
                    { value: '3600000', label: '1 hour' },
                  ]}
                  disabled={saving}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="verifySignature">Verify Signature</Label>
                  <p className="text-sm text-muted-foreground">Require HMAC SHA-256 signature</p>
                </div>
                <Switch
                  id="verifySignature"
                  checked={editForm.verifySignature}
                  onCheckedChange={(checked) => setEditForm({ ...editForm, verifySignature: checked })}
                  disabled={saving}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="paused">Paused</Label>
                  <p className="text-sm text-muted-foreground">Pause event ingestion</p>
                </div>
                <Switch
                  id="paused"
                  checked={editForm.paused}
                  onCheckedChange={(checked) => setEditForm({ ...editForm, paused: checked })}
                  disabled={saving}
                />
              </div>
              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setEditMode(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  Save Changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      </Dialog>

      <Dialog open={deleting} onOpenChange={setDeleting}>
        <div className="fixed inset-0 z-50 bg-black/50" onClick={() => setDeleting(false)} />
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="relative w-full max-w-md rounded-lg bg-card p-6 shadow-lg">
            <h2 className="text-lg font-semibold mb-2">Delete Endpoint</h2>
            <p className="text-muted-foreground mb-6">This action cannot be undone. All events and configuration will be permanently deleted.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleting(false)}>Cancel</Button>
              <Button variant="destructive" onClick={handleDelete} loading={deleting}>
                Delete
              </Button>
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

import { X } from 'lucide-react';