-- Commit the enum extension before later migrations use it as a default.
ALTER TYPE "EmailDeliveryStatus" ADD VALUE 'PENDING';
