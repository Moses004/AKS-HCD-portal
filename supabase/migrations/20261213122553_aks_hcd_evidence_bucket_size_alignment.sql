-- Enforce the same 25 MB evidence ceiling at the storage boundary.
-- Both LGA activity media and state-level evidence upload flows validate 25 MB
-- in the client; the bucket must not permit a larger direct API upload.
UPDATE storage.buckets
SET file_size_limit = 26214400
WHERE id = 'hcd-evidence-vault';
