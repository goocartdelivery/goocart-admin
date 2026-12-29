# Screen inventory

| Screen | Status | Data source |
|---|---|---|
| Review Overview | Available | review list + analytics summary |
| Product Reviews | Available | admin reviews, `subjectType=PRODUCT` |
| Fresh365 Reviews | Available for delivery subject records | admin reviews, `subjectType=FRESH365_DELIVERY` |
| Bike Taxi Reviews | Available for service-order records | admin reviews, `subjectType=SERVICE_ORDER`, client service filter |
| Parcel Reviews | Available for service-order records | admin reviews, `subjectType=SERVICE_ORDER`, client service filter |
| Moderation Queue | Available | admin reviews, `status=PENDING` |
| Reported Reviews | Available on loaded results | report count client filter |
| Review Analytics | Available | analytics summary endpoint |
| Restaurant, Vendor, Delivery Partner Reviews | Clearly marked unavailable | backend has no matching review subject contract |
| Audit History | Clearly marked unavailable | no review-specific audit endpoint |

The catalog now exposes rating status and a View reviews action for non-food catalog products. Food menu data remains on its existing backend model and has no unified review endpoint in the current contract.
